# ⚡ Campus Load — Institutional Energy Usage Prediction

![Status](https://img.shields.io/badge/status-completed-2DD4BF?style=flat-square)
![Python](https://img.shields.io/badge/Python-3.x-3776AB?style=flat-square&logo=python&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?style=flat-square&logo=scikitlearn&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)

Predicts how much energy (kWh) a campus building will use from occupancy, weather, CO₂ levels and appliance/HVAC activity. Administrators can use it to plan HVAC and appliance schedules and cut waste. The project goes from raw data through model tuning to a deployed web app with authentication and an admin dashboard.

| | |
|---|---|
| **Course** | Project-Based Learning — PCS253, Graphic Era University (Problem ID 23) |
| **Team** | Saksham Jain · Satyam Kumar · Ayush Kumar Verma — Section P (G1) |
| **Live demo** | <!-- paste your Render URL here, or delete this row --> |

<!-- Add a screenshot of the Predict page — it's the first thing visitors look at:
![Campus Load prediction page](docs/predict-page.png) -->

---

## 📈 Results

| Stage | Data | Best model | Test R² | RMSE (kWh) | MAE (kWh) |
|---|---|---|---|---|---|
| Phase 2 — baseline | 1,051 rows · 8 features | SVR | 0.3706 | 67.99 | 31.50 |
| **Phase 3 — final** | **2,085 rows · 25 features** | **Gradient Boosting (tuned)** | **0.8146** | **30.46** | **23.04** |

The final model also scored a **5-fold cross-validated R² of 0.819**, so the gain holds across splits and isn't one lucky split.

<details>
<summary><b>All tuned models (Phase 3 test set)</b></summary>

| Model | R² | RMSE | MAE | CV R² |
|---|---|---|---|---|
| Gradient Boosting | **0.8146** | **30.46** | **23.04** | **0.8192** |
| Random Forest | 0.8110 | 30.76 | 23.58 | 0.8127 |
| SVR | 0.8026 | 31.44 | 24.04 | 0.8012 |
| Decision Tree | 0.7703 | 33.91 | 26.70 | 0.7496 |
| KNN | 0.7307 | 36.72 | 28.18 | 0.7249 |
| Ridge | 0.6923 | 39.25 | 29.05 | 0.7300 |

</details>

### What took R² from 0.37 to 0.81

| # | Problem in Phase 2 | Fix in Phase 3 |
|---|---|---|
| 1 | `dropna` threw away half the data | Median imputation recovered **1,034 rows** (1,051 → 2,085) |
| 2 | Target had impossible values (−189 to 2,749 kWh) | Removed negatives and 3×IQR extremes, leaving a range of 20 to 458 kWh |
| 3 | Forward selection kept only 8 of 21 features | Used all 21 features |
| 4 | No feature interactions | Added CO₂ × Students, Temp × Humidity, HVAC × Appliance, Students × Appliance |
| 5 | Default hyperparameters | GridSearchCV with 5-fold CV across 6 model families |

---

## 🌐 Web App

A FastAPI backend serves the saved model, and a React frontend calls it.

- **Pages:** Landing · Login/Register · Predict (with a gauge view) · Admin dashboard
- **Backend:** FastAPI, SQLAlchemy (PostgreSQL in production, SQLite locally), JWT in httpOnly cookies, argon2 password hashing, role-based admin routes, rate limiting
- **Admin:** usage stats, prediction history, CSV export
- **Frontend:** React, Vite, Tailwind CSS, Framer Motion
- **Deploy:** Docker on Render (`render.yaml`) with a Neon Postgres database

Local setup and environment variables are in [`web-app/README.md`](web-app/README.md).

---

## 📁 Repository Structure

```
Phase 1/    synopsis, raw dataset, preprocessing (imputation, scaling, forward selection, PCA)
Phase 2/    baseline training of 8 regressors, Phase 2 report
Phase 3/    pipeline fixes, tuning, final model export, prediction notebook, Phase 3 report
web-app/    FastAPI backend + React frontend + Dockerfile
render.yaml one-click Render deployment
```

## ▶️ Reproduce the Results

```bash
git clone https://github.com/kr-Satyam09/Python_PBL.git
cd Python_PBL
pip install pandas numpy scikit-learn matplotlib seaborn jupyter
jupyter notebook "Phase 3/Model_Improve+Export.ipynb"
```

Run all cells. The final model and preprocessing objects are saved to `Phase 3/saved_model/`.

---

## ⚠️ Limitations

- **Slight data leakage.** Median imputation and `StandardScaler` are fitted on the full dataset before the train/test split, so the test score may be a little optimistic. Wrapping them in a scikit-learn `Pipeline` fitted on the training data only would fix this.
- **One institution's data.** The model may not transfer to buildings with different usage patterns.
- **No time-series modelling.** Each reading is treated independently, so effects like the previous hour's load aren't used.

## 🔭 What's Next

This repository is **complete** as submitted for PCS253. An upgraded version will live in a separate repository. Planned changes include a leak-free pipeline, time-based features, model explainability (e.g., SHAP) and retraining on new data. <!-- add the new repo link here when it exists -->

---

<sub>Built by Saksham Jain, Satyam Kumar and Ayush Kumar Verma · Graphic Era University, 2026</sub>
