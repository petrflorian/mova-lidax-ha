# MOVA LiDAX 0.1 Production Checklist

Checklist pro build `0.1.5`.

## Doporučená Instalace Přes HACS

1. V HACS přidej custom repository:

```text
https://github.com/petrflorian/mova-lidax-ha
```

2. Kategorie:

```text
Integration
```

3. Nainstaluj `MOVA LiDAX`.
4. Restartuj Home Assistant.
5. Přidej integraci v `Settings -> Devices & services -> Add integration -> MOVA LiDAX`.
6. Přihlas MOVA účet:

```text
Region: eu
Account type: mova
```

7. Otevři `MOVA LiDAX` v levém sidebaru.

## Ruční Instalace

Ruční instalace je jen fallback. Kopíruje se jeden adresář:

```text
dist/mova-lidax-0.1.5/custom_components/mova_lidax -> /config/custom_components/mova_lidax
```

Potom restartuj Home Assistant a přidej integraci.

Nekopíruj samostatný `dreame_mower`; od `0.1.2` je potřebný transport uvnitř `mova_lidax/dreame`.

## Lokální Build

```bash
cd /Users/petr/Projects/mova
./scripts/build-mova-lidax-release.sh
```

Výstup:

```text
/Users/petr/Projects/mova/dist/mova-lidax-0.1.5
```

## První Validace

V `Developer tools -> States` zkontroluj základní entity:

- `lawn_mower.lidax_ultra`
- `select.lidax_ultra`
- `sensor.lidax_ultra`
- `sensor.lidax_ultra_state`
- `sensor.lidax_ultra_task_status`
- `sensor.lidax_ultra_do_not_disturb`
- `sensor.lidax_ultra_current_mowing_progress`
- `sensor.lidax_ultra_mowing_history`
- `camera.lidax_ultra_map`

Entity ID se může lišit, pokud v HA už existovaly staré entity se stejným názvem. Vestavěný panel hledá i suffixed LiDAX entity.

## Očekávané UI

Po úspěšném načtení integrace se v sidebaru objeví:

```text
MOVA LiDAX
```

Není potřeba upravovat `configuration.yaml`, přidávat `lovelace:` sekci ani kopírovat dashboard YAML.

## Známé Limity 0.1

- Cloud only.
- Live poloha sekačky a nedávná trasa v mapě závisí na cloud/MQTT pose telemetry `1.4`.
- Při offline stavu nebo výpadku MQTT se live marker může dočasně zastavit.
- Video feed není implementovaný.
- Plánování a DND se zatím nastavují v aplikaci MOVA Home.
- HA slouží pro monitoring, přepínání map, historii a základní akce.
