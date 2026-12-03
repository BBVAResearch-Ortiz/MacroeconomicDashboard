"""Fetch a small Eurostat pilot into the dashboard snapshot schema.

Run with: python scripts/fetch_eurostat.py
The output is deliberately separate from the published eurozone data.
"""
import json
import math
import os
import urllib.error
import urllib.parse
import urllib.request
import re
from datetime import datetime, timezone
from pathlib import Path


API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
OUT = Path(os.environ.get(
    "EUROSTAT_JSON_PATH", "drive_ingestion/snapshots/eurozone-eurostat-pilot.json"
))
GEO = os.environ.get("EUROSTAT_GEO", "EA21")
HICP_GEO = os.environ.get("EUROSTAT_GEO_HICP", "EA")
SERIES = {
    "eurostat_gdp_qoq": {
        "dataset": "namq_10_gdp",
        "filters": {"freq": "Q", "unit": "CLV_PCH_SM", "na_item": "B1GQ", "s_adj": "SCA", "geo": GEO},
        "title": "PIB real · variación trimestral (Eurostat)", "unit_label": "%",
        "title_en": "Real GDP · quarterly change (Eurostat)",
        "note_en": "Real GDP growth, seasonally and calendar adjusted (SCA).",
        "frequency": "Trimestral", "block": "actividad", "area": "actividad_empresarial",
        "source": "Eurostat · National accounts (nama_10_gdp)",
        "source_url": "https://ec.europa.eu/eurostat/databrowser/view/namq_10_gdp/default/table",
        "note": "Crecimiento trimestral del PIB real, ajustado estacional y de calendario (SCA).",
    },
    "eurostat_hicp_yoy": {
        "dataset": "prc_hicp_manr",
        # This dataset currently exposes the floating euro-area aggregate as EA;
        # the fixed EA21 code returns no observations for this table version.
        "filters": {"freq": "M", "unit": "RCH_A", "coicop": "CP00", "geo": HICP_GEO},
        "title": "IPCA general · variación interanual (Eurostat)", "unit_label": "%",
        "title_en": "Headline HICP · annual rate (Eurostat)",
        "note_en": "Annual inflation rate published by Eurostat; uses the changing-composition EA aggregate because this dataset does not currently return EA21.",
        "frequency": "Mensual", "block": "precios", "area": "precios",
        "source": "Eurostat · Harmonised index of consumer prices (prc_hicp_manr)",
        "source_url": "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_manr/default/table",
        "note": "Tasa interanual publicada por Eurostat; agregado EA de composición cambiante. El dataset consultado aún no ofrece EA21.",
    },
    "eurostat_unemployment": {
        "dataset": "une_rt_m",
        "filters": {"freq": "M", "s_adj": "SA", "unit": "PC_ACT", "age": "TOTAL", "sex": "T", "geo": GEO},
        "title": "Tasa de paro · total (Eurostat)", "unit_label": "%",
        "title_en": "Unemployment rate · total (Eurostat)",
        "note_en": "Harmonised unemployment rate published by Eurostat.",
        "frequency": "Mensual", "block": "empleo", "area": "empleo",
        "source": "Eurostat · Unemployment by sex and age (une_rt_m)",
        "source_url": "https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table",
        "note": "Tasa armonizada publicada por Eurostat.",
    },
}


def get_jsonstat(dataset, filters):
    query = urllib.parse.urlencode({**filters, "lang": "EN"})
    request = urllib.request.Request(
        API + dataset + "?" + query,
        headers={"User-Agent": "MacroeconomicDashboard/1.0 (Eurostat public data)"},
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            payload = json.load(response)
    except urllib.error.URLError as error:
        raise RuntimeError(f"Eurostat request failed for {dataset}: {error}") from error
    if not isinstance(payload, dict) or "id" not in payload or "value" not in payload:
        raise ValueError(f"Unexpected JSON-stat response for {dataset}")
    return payload


def observations(payload):
    dimensions = payload["id"]
    sizes = payload["size"]
    time_pos = dimensions.index("time")
    time_categories = payload["dimension"]["time"]["category"]["index"]
    # JSON-stat category indexes can be either an ordered list or a label-to-index map.
    times = list(time_categories) if isinstance(time_categories, list) else [
        key for key, _ in sorted(time_categories.items(), key=lambda item: item[1])
    ]
    values = payload["value"]
    if isinstance(values, list):
        flat = values
    else:
        flat = [values.get(str(index)) for index in range(math.prod(sizes))]
    result = []
    for flat_index, value in enumerate(flat):
        if value is None:
            continue
        remainder = flat_index
        coordinates = [0] * len(sizes)
        for axis in range(len(sizes) - 1, -1, -1):
            coordinates[axis] = remainder % sizes[axis]
            remainder //= sizes[axis]
        period = times[coordinates[time_pos]]
        quarter = re.fullmatch(r"(\d{4})-Q([1-4])", period)
        if quarter:
            day = f"{quarter.group(1)}-{(int(quarter.group(2)) - 1) * 3 + 1:02d}-01"
        elif len(period) == 4:
            day = period + "-01-01"
        elif len(period) == 7:
            day = period + "-01"
        else:
            day = period
        result.append([day, float(value)])
    return sorted(result)


def main():
    output = {}
    for series_id, config in SERIES.items():
        payload = get_jsonstat(config["dataset"], config["filters"])
        data = observations(payload)
        if not data:
            raise ValueError(
                f"Eurostat returned no observations for {series_id}; "
                f"dataset={config['dataset']}, filters={config['filters']}"
            )
        output[series_id] = {
            "titulo_serie": config["title"],
            "subtitulo_descripcion": config["note"],
            "transformacion_y_calculo": "Serie original publicada; sin transformación adicional.",
            "fuente": config["source"],
            "frecuencia_y_cobertura_temporal": f"{config['frequency']} ({data[0][0]} a {data[-1][0]})",
            "tipo_grafico": "Line chart",
            "bloque": config["block"],
            "área": config["area"],
            "frecuencia": config["frequency"],
            "unidad": config["unit_label"],
            "source_url": config["source_url"],
            "translations": {"en": {
                "titulo_serie": config["title_en"],
                "subtitulo_descripcion": config["note_en"],
            }},
            "observaciones": data,
        }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "origen": {"name": "Eurostat Statistics API", "geo": GEO,
                   "geo_ipca": HICP_GEO,
                   "actualizado_utc": datetime.now(timezone.utc).isoformat()},
        "series": output,
    }, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(output)} series to {OUT}")


if __name__ == "__main__":
    main()
