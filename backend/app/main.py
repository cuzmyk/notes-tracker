from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel


class HealthStatus(BaseModel):
    status: Literal["ok"]


app = FastAPI(title="Трекер записок")


@app.get("/api/health", response_model=HealthStatus)
def health() -> HealthStatus:
    return HealthStatus(status="ok")
