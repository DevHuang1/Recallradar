# Heat & Haze Module

Offline-first screening guide at `/heat/`.

## What it does

- Estimates heat index from air temperature and relative humidity using the Rothfusz regression.
- Screens PM2.5 against WHO 24-hour guideline bands.
- Builds a profile-aware action card for:
  - general adults
  - children
  - older adults
  - pregnant people
  - outdoor workers
- Works with no network and stores no personal data.

## What it does not do

- It does not forecast weather.
- It does not read a live AQI/PSI or local sensor.
- It does not diagnose illness or replace emergency services.
- It does not use national thresholds; national agencies may classify risk differently.

## Method

`heat-model.mjs` exposes pure functions:

- `heatIndexCelsius(temperatureC, humidity)`
- `heatCategory(heatIndex)`
- `pm25Category(pm25)`
- `buildActionPlan({ profile, heat, haze })`
- `actionCardText(inputs)`

Heat categories use estimated heat-index thresholds of 27°C, 32°C, 41°C and 54°C. PM2.5 bands use 15, 35, 55 and 150 µg/m³ as screening points. These are not national AQI/PSI categories.

## Sources

- [ASEAN Specialised Meteorological Centre](https://asmc.asean.org/home/)
- [WHO — heat and health](https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health)
- [WHO — ambient air quality and health](https://www.who.int/news-room/fact-sheets/detail/ambient-(outdoor)-air-quality-and-health)
- [METMalaysia](https://www.met.gov.my/)
- [Malaysia DOE air pollutant index](https://eqms.doe.gov.my/)

## Tests

```bash
node --test frontend/tests/heat.test.mjs
```

Tests cover known heat-index values, category thresholds, PM2.5 bands, profile actions, and the “not an official warning” language.
