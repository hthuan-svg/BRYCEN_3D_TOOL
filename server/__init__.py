"""BRYCEN BPO 3D platform backend (Track B) - FastAPI package.

Regular package marker: without it this directory is only a namespace package,
which loses to the regular module app/server.py whenever app/ is on sys.path
(tests prepend app/; Docker PYTHONPATH=/app:/app/app contains app/server.py).
"""
