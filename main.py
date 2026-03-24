from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from routers.pipeline_router import router
from utils.logger import get_logger

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info("Cert Skills Pipeline API starting up")
    yield
    logger.info("Cert Skills Pipeline API shutting down")


app = FastAPI(
    title="Cert Skills Analysis Pipeline",
    description=(
        "Validates AI-extracted certification skills against canonical ground-truth skills. "
        "Upload an .xlsx file via POST /api/v1/analyze to receive a JSON gap analysis report."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # cannot combine wildcard origin with credentials per CORS spec
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)

# Serve the React frontend — catch-all SPA route must come last
app.mount("/assets", StaticFiles(directory="frontend/dist/assets"), name="assets")

@app.get("/", response_class=FileResponse)
async def serve_index():
    return FileResponse("frontend/dist/index.html")

@app.get("/{full_path:path}", response_class=FileResponse)
async def serve_spa(full_path: str):
    return FileResponse("frontend/dist/index.html")
