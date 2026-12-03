"""Fetch HICP pilots from INSEE and CBS into the eurozone national snapshot."""
import json
import os
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

OUT = Path(os.environ.get(
    "EUROZONE_NATIONAL_JSON_PATH",
    "drive_ingestion/snapshots/eurozone-national.json",
))


def get(url):
    req = urllib.request.Request(url, headers={
        "User-Agent": "MacroeconomicDashboard/1.0 (public statistical data)",
        "Accept": "application/json, application/xml, text/xml",
    })
    with urllib.request.urlopen(req, timeout=60) as response:
        return response.read()


def series(title, note, values, source, source_url, country):
    title_en = "Headline HICP - annual rate (INSEE)" if country == "france" else "Headline HICP - annual rate (CBS)"
    note_en = ("Annual rate derived from the headline HICP index, 2025 base year." if country == "france"
               else "Annual rate published directly by CBS; HICP, 2025 base year.")
    return {
        "titulo_serie": "IPCH general - variacion interanual (INSEE)" if country == "france" else "IPCH general - variacion interanual (CBS)",
        "subtitulo_descripcion": "Tasa interanual calculada desde el indice IPCH general, base 2025." if country == "france" else "Tasa interanual publicada directamente por CBS; IPCH, base 2025.",
        "transformacion_y_calculo": "Tasa interanual publicada" if country == "netherlands" else "Variacion interanual calculada a partir del indice IPCH (t / t-12 - 1) * 100.",
        "fuente": source,
        "frecuencia_y_cobertura_temporal": f"Mensual ({values[0][0]} a {values[-1][0]})",
        "tipo_grafico": "Line chart", "bloque": "precios", "área": "precios",
        "frecuencia": "Mensual", "unidad": "%", "source_url": source_url,
        "translations": {"en": {"titulo_serie": title_en, "subtitulo_descripcion": note_en}},
        "observaciones": values,
    }


def fetch_france():
    url = "https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/011812231?detail=dataonly"
    root = ET.fromstring(get(url))
    index = {}
    for obs in root.iter():
        if obs.tag.endswith("Obs"):
            period, value = obs.attrib.get("TIME_PERIOD"), obs.attrib.get("OBS_VALUE")
            if period and value:
                index[period] = float(value)
    rates = []
    for period, value in sorted(index.items()):
        year, month = map(int, period.split("-"))
        previous = f"{year - 1:04d}-{month:02d}"
        if previous in index:
            rates.append([f"{period}-01", round((value / index[previous] - 1) * 100, 4)])
    if not rates:
        raise ValueError("INSEE returned no year-on-year HICP observations")
    return series("IPCH general · variación interanual (INSEE)",
                  "Tasa interanual calculada desde el índice IPCH general, base 2025.", rates,
                  "INSEE · Banque de données macroéconomiques (BDM)",
                  "https://www.insee.fr/fr/statistiques/serie/011812231", "france")


def fetch_netherlands():
    base = "https://opendata.cbs.nl/ODataApi/OData/86144ENG/TypedDataSet"
    query = {
        "$filter": "ExpenditureCategories eq 'T001112  '",
        "$select": "Periods,AnnualRateOfChangeHICP_5,ExpenditureCategories",
        "$orderby": "Periods asc", "$top": "5000",
    }
    payload = json.loads(get(base + "?" + urllib.parse.urlencode(query)).decode("utf-8-sig"))
    values = []
    for row in payload.get("value", []):
        period, value = row.get("Periods"), row.get("AnnualRateOfChangeHICP_5")
        if period and value is not None:
            match = re.fullmatch(r"(\d{4})MM(\d{2})", period)
            if match:
                values.append([f"{match.group(1)}-{match.group(2)}-01", float(value)])
    values.sort()
    if not values:
        raise ValueError("CBS returned no monthly HICP observations")
    return series("IPCH general · variación interanual (CBS)",
                  "Tasa interanual publicada directamente por CBS; IPCH, base 2025.", values,
                  "CBS · Consumer prices, HICP (table 86144ENG)",
                  "https://www.cbs.nl/en-gb/figures/detail/86144ENG", "netherlands")


def main():
    countries = {
        "france": {"name": "Francia", "status": "ok", "series": {}},
        "netherlands": {"name": "Países Bajos", "status": "ok", "series": {}},
        "italy": {"name": "Italia", "status": "pending_istat_access", "series": {}},
        "germany": {"name": "Alemania", "status": "requires_destatis_api_token", "series": {}},
    }
    failures = {}
    for country, fetcher in (("france", fetch_france), ("netherlands", fetch_netherlands)):
        try:
            countries[country]["series"][country + "_hicp_yoy"] = fetcher()
        except Exception as error:
            countries[country]["status"] = "fetch_error"
            failures[country] = str(error)
    snapshot = {
        "origen": {"name": "National statistical institute APIs", "actualizado_utc": datetime.now(timezone.utc).isoformat()},
        "countries": countries,
        "issues": failures,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps({key: {"status": value["status"], "series": list(value["series"])} for key, value in countries.items()}, ensure_ascii=False))
    if failures:
        raise SystemExit("One or more national API fetches failed; see snapshot issues.")


if __name__ == "__main__":
    main()
