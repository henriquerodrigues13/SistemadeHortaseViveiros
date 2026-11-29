from fastapi import APIRouter, HTTPException, Depends, Query
from backend.app.core import  deps

router = APIRouter(tags=["rotas de login e cadastro de adminitrador"])