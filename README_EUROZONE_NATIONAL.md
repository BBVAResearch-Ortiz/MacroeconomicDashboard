# National API pilot for the euro area

The country selector is inside `eurozona.html`; the home page links only to the euro area. Run `python scripts/fetch_eurozone_national.py` to refresh `drive_ingestion/snapshots/eurozone-national.json`.

## Loaded series

- France, INSEE BDM/SDMX: monthly headline HICP, January 1997 to November 2026. INSEE returns the index; the connector calculates the annual rate as `(index[t] / index[t-12] - 1) * 100`. Latest fetched rate: 3.1825% in November 2026. [INSEE series 011812231](https://www.insee.fr/fr/statistiques/serie/011812231).
- Netherlands, CBS OData: monthly headline HICP, January 1997 to November 2026. The connector reads the published annual rate for total expenditure category `T001112` in table 86144ENG. Latest fetched rate: 3.0% in November 2026. [CBS table 86144ENG](https://www.cbs.nl/en-gb/figures/detail/86144ENG).

National figures can differ from Eurostat because of revisions, index base, and release timing. France's annual rate is calculated from the index; the Netherlands rate is published directly.

## Not loaded yet

- Germany: Destatis Genesis returned HTTP 401 without registered API credentials. The connector is not implemented in this pilot.
- Italy: Istat SDMX did not return a reliable response during the API probe. Istat documents request-rate limits, so the pilot leaves this series pending rather than retrying aggressively or presenting a PDF series as API data.

The snapshot records the pending country statuses, so the selector explains why no series is shown for these two countries.
