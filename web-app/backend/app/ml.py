"""Serves the Gradient Boosting model exactly as predict.ipynb does (same column order, same interactions)."""
import warnings
import joblib, numpy as np
from pathlib import Path
from .config import settings

warnings.filterwarnings("ignore", message="X does not have valid feature names")

_d = Path(settings.model_dir)
MODEL, SCALER = joblib.load(_d / "best_model.pkl"), joblib.load(_d / "scaler.pkl")   # trusted files only: pickle executes code
ENC, INFO = joblib.load(_d / "label_encoders.pkl"), joblib.load(_d / "model_info.pkl")
MED, FEATURES, NUM, CAT = INFO["medians"], INFO["feature_names"], INFO["numerical_columns"], INFO["categorical_columns"]

# The raw CSV has typos/case duplicates that leaked into the encoders: hidden from the UI, still accepted as input.
HIDDEN = {"nan", "Labratory", "cafeteria", "RAINY", "sunny", "cooling", "EXAM"}
ORDER = {"Occupancy_Level": ["Low", "Medium", "High", "Full"], "Shift": ["Morning", "Afternoon", "Evening", "Night"],
         "Season": ["Spring", "Summer", "Fall", "Winter"]}
OPTIONS = {c: sorted((str(k) for k in ENC[c].classes_ if k not in HIDDEN),
                     key=lambda k: ORDER[c].index(k) if c in ORDER else 0) for c in CAT}
# "Typical" ranges: soft hints only. Nothing is ever rejected for being outside them.
RANGES = {"Time_of_Day": (0, 23), "Students_Present": (0, 1000), "Temperature_C": (15, 40), "Appliance_Usage": (0, 59),
          "Day_of_Week": (1, 7), "Month": (1, 12), "Humidity_Percent": (0, 100), "Wind_Speed_kmh": (0, 50),
          "Solar_Radiation_Wm2": (0, 1000), "HVAC_Usage_kW": (0, 30), "Lighting_Usage_kW": (0, 15),
          "Water_Usage_Liters": (100, 3000), "CO2_Level_ppm": (300, 1200)}
BANDS = [(50, "Very Low", "Minimal activity: likely off-hours or a holiday."),
         (150, "Low", "Light usage: few appliances or students present."),
         (250, "Moderate", "A normal day with regular activity."),
         (350, "High", "Heavy usage: many students, high appliance load."),
         (float("inf"), "Very High", "Peak usage: consider energy-saving measures.")]

def public_schema():
    return {"numeric": {c: {"median": float(MED[c]), "range": RANGES[c]} for c in NUM}, "categorical": OPTIONS,
            "model": {"name": INFO["model_name"], "r2": INFO["best_r2_score"], "rmse": INFO["best_rmse"],
                      "mae": INFO["best_mae"], "rows": INFO["training_rows"]},
            "importances": [{"name": n, "value": round(float(v), 3)} for n, v in
                            sorted(zip(FEATURES, MODEL.feature_importances_), key=lambda t: -t[1])[:10]]}

def _match(col, v):
    s = "" if v is None else str(v).strip().lower()
    return next((k for k in OPTIONS[col] + [str(x) for x in ENC[col].classes_] if s and k.lower() == s), None)

def predict(raw: dict) -> dict:
    row, notes, used, labels = {}, [], [], {}
    for c in NUM:
        try: v = float(raw.get(c))
        except (TypeError, ValueError): v = float("nan")
        if not np.isfinite(v): v = float(MED[c]); used.append(c)
        else:
            lo, hi = RANGES[c]
            if not lo <= v <= hi:
                notes.append(f"{c.replace('_', ' ')} ({v:g}) is outside the usual {lo}–{hi}. It was accepted, but the forecast is less reliable.")
        row[c] = v
    for c in CAT:
        k = _match(c, raw.get(c))
        if k is None:
            if str(raw.get(c) or "").strip(): notes.append(f"'{raw[c]}' isn't a known {c.replace('_', ' ')}; used {OPTIONS[c][0]}.")
            k = OPTIONS[c][0]; used.append(c)
        labels[c], row[c] = k, int(ENC[c].transform([k])[0])
    row["CO2_x_Students"] = row["CO2_Level_ppm"] * row["Students_Present"]
    row["Temp_x_Humidity"] = row["Temperature_C"] * row["Humidity_Percent"]
    row["HVAC_x_Appliance"] = row["HVAC_Usage_kW"] * row["Appliance_Usage"]
    row["Students_x_Appliance"] = row["Students_Present"] * row["Appliance_Usage"]
    x = np.array([[row[f] for f in FEATURES]], dtype=float)   # numpy only: pandas is no longer a dependency
    kwh = max(0.0, float(MODEL.predict(SCALER.transform(x))[0]))
    _, level, note = next(b for b in BANDS if kwh < b[0])
    rm = INFO["best_rmse"]
    return {"kwh": round(kwh, 2), "low": round(max(0, kwh - rm), 2), "high": round(kwh + rm, 2), "level": level,
            "note": note, "values": {c: row[c] for c in NUM}, "defaulted": used, "warnings": notes, "clean": {**{c: row[c] for c in NUM}, **labels}}
