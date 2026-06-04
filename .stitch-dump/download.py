#!/usr/bin/env python3
"""Descarga HTML e imagen de las 9 pantallas de Stitch via JSON-RPC."""
import json
import re
import sys
import urllib.request
import urllib.error
from pathlib import Path

API_KEY = "REDACTED-STITCH-KEY"
PROJECT_ID = "7916782601498887425"
MCP_URL = "https://stitch.googleapis.com/mcp"

SCREENS = [
    ("01-solicitar-acceso", "7562148964ea49979104fc1b7bf7603f", "UstaFlow - Solicitar Acceso (Minimalista)"),
    ("02-iniciar-sesion",   "59ed4fa81d0f404383c1c10a44236be9", "UstaFlow - Iniciar Sesión (Minimalista)"),
    ("03-panel-control",    "24f29e3098fb4cbf8523c158cdc489f8", "UstaFlow - Panel de Control (Ejecutivo)"),
    ("04-nuevo-cliente",    "ce689a7accd847749f78367c55a0d09a", "UstaFlow - Nuevo Cliente"),
    ("05-gestion-clientes", "f89305101e354792877836d5e93bf8fd", "UstaFlow - Gestión de Clientes"),
    ("06-nuevo-servicio",   "3541cda1fee04bc5b86bd0367315a3f5", "UstaFlow - Nuevo Servicio"),
    ("07-catalogo-servicios","c3c24c0b5e8245f6b18c1960a76514d3", "UstaFlow - Catálogo de Servicios"),
    ("08-nuevo-producto",   "21d0e2fc8fc14a0a94c2e0e287cc5f11", "UstaFlow - Nuevo Producto Premium"),
    ("09-gestion-inventario","230d0f7017a941dd9c2ee761dfa9839e", "UstaFlow - Gestión de Inventario Premium"),
]

HTML_DIR = Path("/home/edeiberu/Descargas/Opencode/.stitch-dump/html")
IMG_DIR = Path("/home/edeiberu/Descargas/Opencode/.stitch-dump/images")
HTML_DIR.mkdir(parents=True, exist_ok=True)
IMG_DIR.mkdir(parents=True, exist_ok=True)

def call_mcp(method, params=None):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}).encode()
    req = urllib.request.Request(
        MCP_URL, data=body,
        headers={
            "X-Goog-Api-Key": API_KEY,
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        text = resp.read().decode()
    text = re.sub(r"^data: ", "", text.strip())
    return json.loads(text)

def download(url, dest):
    req = urllib.request.Request(url, headers={"X-Goog-Api-Key": API_KEY})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    dest.write_bytes(data)
    return len(data)

def main():
    metadata = {}
    for slug, screen_id, title in SCREENS:
        print(f"-> {slug}: get_screen {screen_id[:12]}…", end=" ", flush=True)
        try:
            r = call_mcp("tools/call", {"name": "get_screen", "arguments": {"projectId": PROJECT_ID, "screenId": screen_id}})
            sc = r["result"]["structuredContent"]
            html_url = sc["htmlCode"]["downloadUrl"]
            img_url = sc["screenshot"]["downloadUrl"]
            metadata[slug] = {"title": title, "screenId": screen_id, "htmlUrl": html_url, "imgUrl": img_url}

            html_path = HTML_DIR / f"{slug}.html"
            img_path = IMG_DIR / f"{slug}.png"
            n_html = download(html_url, html_path)
            n_img = download(img_url, img_path)
            print(f"OK html={n_html}B png={n_img}B")
        except urllib.error.HTTPError as e:
            print(f"HTTP {e.code}: {e.reason}")
        except Exception as e:
            print(f"ERR {type(e).__name__}: {e}")

    meta_path = Path("/home/edeiberu/Descargas/Opencode/.stitch-dump/metadata.json")
    meta_path.write_text(json.dumps(metadata, indent=2, ensure_ascii=False))
    print(f"\nMetadata -> {meta_path}")

if __name__ == "__main__":
    main()
