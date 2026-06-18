class MovaLidaxPanel extends HTMLElement {
  set hass(hass) {
    this._hass = hass;
    this.render();
  }

  connectedCallback() {
    this.render();
  }

  allEntities() {
    return Object.keys(this._hass?.states || {}).filter((entityId) => entityId.includes("lidax_ultra"));
  }

  entityId(domain, preferred, suffixes = []) {
    const states = this._hass?.states || {};
    if (states[preferred]) return preferred;

    const candidates = this.allEntities().filter((entityId) => entityId.startsWith(`${domain}.lidax_ultra`));
    for (const suffix of suffixes) {
      const found = candidates.find((entityId) => entityId.endsWith(suffix));
      if (found) return found;
    }

    return candidates[0] || preferred;
  }

  entitiesBy(domain, matcher) {
    return this.allEntities()
      .filter((entityId) => entityId.startsWith(`${domain}.`))
      .filter((entityId) => matcher(entityId, this._hass.states[entityId]))
      .sort((a, b) => a.localeCompare(b));
  }

  entity(entityId) {
    return this._hass?.states?.[entityId];
  }

  state(entityId) {
    const entity = this.entity(entityId);
    if (!entity || entity.state === "unknown" || entity.state === "unavailable") return "N/A";
    return entity.state;
  }

  attr(entityId, key, fallback = null) {
    return this.entity(entityId)?.attributes?.[key] ?? fallback;
  }

  friendlyName(entityId) {
    return this.attr(entityId, "friendly_name", entityId.replace(/^[^.]+\./, "").replaceAll("_", " "));
  }

  cameraEntity() {
    const cameras = this.entitiesBy("camera", () => true);
    const usable = cameras.filter((entityId) => this.entity(entityId)?.state !== "unavailable");
    const ranked = [
      "camera.lidax_ultra_map_3",
      "camera.lidax_ultra_map",
      ...usable.filter((entityId) => entityId.includes("_saved_map")),
      ...usable,
      ...cameras,
    ];
    return ranked.find((entityId, index) => ranked.indexOf(entityId) === index && this.entity(entityId)) || null;
  }

  call(domain, service, data = {}, target = {}) {
    this._hass.callService(domain, service, data, target);
  }

  cameraUrl(camera) {
    const entityPicture = this.attr(camera, "entity_picture");
    const cacheBust = encodeURIComponent(this.state(camera));
    if (entityPicture) {
      return `${entityPicture}${entityPicture.includes("?") ? "&" : "?"}cache=${cacheBust}`;
    }
    const token = this.attr(camera, "access_token");
    return `/api/camera_proxy/${camera}${token ? `?token=${token}&` : "?"}cache=${cacheBust}`;
  }

  renderRows(entityIds) {
    if (!entityIds.length) return `<div class="empty">Žádné entity nejsou aktuálně dostupné.</div>`;
    return entityIds.map((entityId) => `
      <div class="row" data-entity="${entityId}">
        <div>
          <div class="row-name">${this.friendlyName(entityId)}</div>
          <div class="row-id">${entityId}</div>
        </div>
        <div class="row-state">${this.state(entityId)}</div>
      </div>
    `).join("");
  }

  renderHistory(historyEntity) {
    const rows = this.attr(historyEntity, "history", []) || [];
    if (!rows.length) return `<div class="empty">Historie sečení zatím není načtená.</div>`;
    return `
      <table>
        <thead>
          <tr>
            <th>Datum</th>
            <th>Mapa</th>
            <th>Plocha</th>
            <th>Délka</th>
            <th>Dokončení</th>
          </tr>
        </thead>
        <tbody>
          ${rows.slice(0, 10).map((item) => {
            const rawDate = item.created_at || item.start_time;
            const date = rawDate ? new Date(rawDate).toLocaleString("cs-CZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "N/A";
            return `
              <tr>
                <td>${date}</td>
                <td>${item.map_name || "N/A"}</td>
                <td>${item.mowed_area ?? "N/A"} m²</td>
                <td>${item.duration ?? "N/A"} min</td>
                <td>${item.completion_percent ?? "N/A"} %</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  }

  renderControls(select, mower) {
    const options = this.attr(select, "options", []) || [];
    return `
      <div class="actions">
        <button data-action="start" title="Start mowing"><ha-icon icon="mdi:play"></ha-icon></button>
        <button class="secondary" data-action="pause" title="Pause"><ha-icon icon="mdi:pause"></ha-icon></button>
        <button class="secondary" data-action="dock" title="Dock"><ha-icon icon="mdi:home-map-marker"></ha-icon></button>
      </div>
      <div class="map-options">
        ${options.map((option) => `<button class="chip" data-map="${option}">${option}</button>`).join("")}
      </div>
    `;
  }

  renderButtonActions(buttons) {
    if (!buttons.length) return `<div class="empty">Žádné button entity nejsou aktuálně dostupné.</div>`;
    return `
      <div class="actions">
        ${buttons.map((entityId) => `
          <button class="secondary" data-button="${entityId}" title="${entityId}">
            ${this.friendlyName(entityId)}
          </button>
        `).join("")}
      </div>
    `;
  }

  bindActions(select, mower) {
    this.querySelectorAll("[data-map]").forEach((button) => {
      button.addEventListener("click", () => this.call("select", "select_option", { option: button.dataset.map }, { entity_id: select }));
    });
    this.querySelector("[data-action='start']")?.addEventListener("click", () => this.call("lawn_mower", "start_mowing", {}, { entity_id: mower }));
    this.querySelector("[data-action='pause']")?.addEventListener("click", () => this.call("lawn_mower", "pause", {}, { entity_id: mower }));
    this.querySelector("[data-action='dock']")?.addEventListener("click", () => this.call("lawn_mower", "dock", {}, { entity_id: mower }));
    this.querySelectorAll("[data-button]").forEach((button) => {
      button.addEventListener("click", () => this.call("button", "press", {}, { entity_id: button.dataset.button }));
    });
  }

  render() {
    if (!this._hass) return;

    const mower = this.entityId("lawn_mower", "lawn_mower.lidax_ultra");
    const battery = this.entityId("sensor", "sensor.lidax_ultra_battery_level", ["_battery_level"]);
    const state = this.entityId("sensor", "sensor.lidax_ultra_state", ["_state"]);
    const taskStatus = this.entityId("sensor", "sensor.lidax_ultra_task_status", ["_task_status"]);
    const select = this.entityId("select", "select.lidax_ultra_selected_map", ["_selected_map"]);
    const activeMap = this.entityId("sensor", "sensor.lidax_ultra_active_map_ha", ["_active_map_ha"]);
    const progress = this.entityId("sensor", "sensor.lidax_ultra_current_mowing_progress", ["_current_mowing_progress"]);
    const mowedArea = this.entityId("sensor", "sensor.lidax_ultra_current_mowed_area", ["_current_mowed_area"]);
    const targetArea = this.entityId("sensor", "sensor.lidax_ultra_current_mowing_target_area", ["_current_mowing_target_area"]);
    const history = this.entityId("sensor", "sensor.lidax_ultra_mowing_history", ["_mowing_history"]);
    const camera = this.cameraEntity();

    const progressValue = Number.parseFloat(this.state(progress));
    const progressPercent = Number.isFinite(progressValue) ? Math.max(0, Math.min(progressValue, 100)) : 0;

    const mapSensors = [
      activeMap,
      this.entityId("sensor", "sensor.lidax_ultra_current_map_area", ["_current_map_area"]),
      this.entityId("sensor", "sensor.lidax_ultra_current_map_zones", ["_current_map_zones"]),
      this.entityId("sensor", "sensor.lidax_ultra_current_map_geometry", ["_current_map_geometry"]),
      this.entityId("sensor", "sensor.lidax_ultra_map_hint", ["_map_hint"]),
      this.entityId("sensor", "sensor.lidax_ultra_saved_maps", ["_saved_maps"]),
      this.entityId("sensor", "sensor.lidax_ultra_map_names", ["_map_names"]),
    ];
    const runtimeSensors = [
      progress,
      mowedArea,
      targetArea,
      this.entityId("sensor", "sensor.lidax_ultra_current_position_x", ["_current_position_x"]),
      this.entityId("sensor", "sensor.lidax_ultra_current_position_y", ["_current_position_y"]),
      this.entityId("sensor", "sensor.lidax_ultra_position_source", ["_position_source"]),
      this.entityId("sensor", "sensor.lidax_ultra_runtime_layers", ["_runtime_layers"]),
      this.entityId("sensor", "sensor.lidax_ultra_current_zone", ["_current_zone"]),
    ];
    const diagnosticSensors = [
      this.entityId("sensor", "sensor.lidax_ultra_cloud_online", ["_cloud_online"]),
      this.entityId("sensor", "sensor.lidax_ultra_cloud_status", ["_cloud_status"]),
      this.entityId("sensor", "sensor.lidax_ultra_cloud_last_update", ["_cloud_last_update"]),
      this.entityId("sensor", "sensor.lidax_ultra_cloud_video_status", ["_cloud_video_status"]),
      this.entityId("sensor", "sensor.lidax_ultra_firmware_version", ["_firmware_version"]),
      this.entityId("sensor", "sensor.lidax_ultra_do_not_disturb", ["_do_not_disturb"]),
      this.entityId("sensor", "sensor.lidax_ultra_do_not_disturb_start", ["_do_not_disturb_start"]),
      this.entityId("sensor", "sensor.lidax_ultra_do_not_disturb_end", ["_do_not_disturb_end"]),
      this.entityId("sensor", "sensor.lidax_ultra_ai_obstacle_detection", ["_ai_obstacle_detection"]),
      this.entityId("sensor", "sensor.lidax_ultra_current_path_avoid_obstacles", ["_current_path_avoid_obstacles"]),
      this.entityId("sensor", "sensor.lidax_ultra_ota_info", ["_ota_info"]),
    ];
    const scheduleSensors = this.entitiesBy("sensor", (entityId) => entityId.includes("schedule"));
    const scheduleSwitches = this.entitiesBy("switch", (entityId) => entityId.includes("schedule"));
    const scheduleTimes = this.entitiesBy("time", (entityId) => entityId.includes("schedule"));
    const cameras = this.entitiesBy("camera", () => true);
    const buttons = this.entitiesBy("button", () => true);

    this.innerHTML = `
      <style>
        :host {
          display: block;
          min-height: 100vh;
          box-sizing: border-box;
          padding: 20px;
          color: var(--primary-text-color);
          background: var(--primary-background-color);
          font-family: var(--ha-font-family-body, sans-serif);
        }
        .wrap { max-width: 1380px; margin: 0 auto; }
        .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 16px;
        }
        h1 { margin: 0; font-size: 30px; line-height: 1.1; letter-spacing: 0; }
        .subtitle { color: var(--secondary-text-color); font-size: 14px; margin-top: 4px; }
        .brand-logo { width: 142px; max-width: 30vw; height: auto; }
        .grid { display: grid; gap: 12px; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: start; }
        .card {
          border: 1px solid var(--divider-color);
          border-radius: 8px;
          background: var(--card-background-color);
          box-shadow: var(--ha-card-box-shadow, none);
          padding: 14px;
          overflow: hidden;
        }
        .span-3 { grid-column: span 3; }
        .span-4 { grid-column: span 4; }
        .span-5 { grid-column: span 5; }
        .span-7 { grid-column: span 7; }
        .span-8 { grid-column: span 8; }
        .span-12 { grid-column: 1 / -1; }
        .label { color: var(--secondary-text-color); font-size: 12px; margin-bottom: 6px; }
        .value { font-size: 24px; font-weight: 700; overflow-wrap: anywhere; }
        .value.small { font-size: 16px; }
        .actions, .map-options { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
        button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 42px;
          min-height: 38px;
          border: 0;
          border-radius: 8px;
          padding: 9px 12px;
          font: inherit;
          font-weight: 650;
          color: var(--text-primary-color);
          background: var(--primary-color);
          cursor: pointer;
        }
        button.secondary, button.chip {
          color: var(--primary-text-color);
          background: color-mix(in srgb, var(--primary-color) 12%, var(--card-background-color));
          border: 1px solid var(--divider-color);
        }
        .bar { height: 12px; border-radius: 999px; background: var(--divider-color); overflow: hidden; margin-top: 10px; }
        .bar > div { height: 100%; width: ${progressPercent}%; background: var(--primary-color); }
        .map-img {
          display: block;
          width: 100%;
          min-height: 360px;
          max-height: 72vh;
          object-fit: contain;
          background: #101418;
          border-radius: 6px;
        }
        .row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 9px 0;
          border-bottom: 1px solid var(--divider-color);
        }
        .row:last-child { border-bottom: 0; }
        .row-name { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
        .row-id { font-size: 11px; color: var(--secondary-text-color); overflow-wrap: anywhere; }
        .row-state { flex: 0 0 auto; max-width: 45%; text-align: right; font-weight: 650; overflow-wrap: anywhere; }
        .section-title { margin: 0 0 10px; font-size: 17px; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        th, td { padding: 8px 6px; border-bottom: 1px solid var(--divider-color); text-align: left; }
        th { color: var(--secondary-text-color); font-weight: 700; }
        .empty { color: var(--secondary-text-color); font-size: 14px; }
        @media (max-width: 980px) {
          :host { padding: 12px; }
          .topbar { align-items: flex-start; flex-direction: column-reverse; }
          .grid { grid-template-columns: 1fr; }
          .span-3, .span-4, .span-5, .span-7, .span-8, .span-12 { grid-column: auto; }
          .map-img { min-height: 260px; max-height: 62vh; }
          .row { align-items: flex-start; flex-direction: column; }
          .row-state { max-width: 100%; text-align: left; }
        }
      </style>
      <div class="wrap">
        <div class="topbar">
          <div>
            <h1>LiDAX Ultra</h1>
            <div class="subtitle">Mapa, live pozice, entity, plány a diagnostika z MOVA integrace.</div>
          </div>
          <img class="brand-logo" src="/mova_lidax_static/logo.png" alt="MOVA">
        </div>

        <div class="grid">
          <div class="card span-3">
            <div class="label">Sekačka</div>
            <div class="value small">${this.state(mower)}</div>
          </div>
          <div class="card span-3">
            <div class="label">Baterie</div>
            <div class="value">${this.state(battery)} %</div>
          </div>
          <div class="card span-3">
            <div class="label">Stav</div>
            <div class="value small">${this.state(state)}</div>
          </div>
          <div class="card span-3">
            <div class="label">Úloha</div>
            <div class="value small">${this.state(taskStatus)}</div>
          </div>

          <div class="card span-8">
            <h2 class="section-title">Mapa</h2>
            ${camera ? `<img class="map-img" src="${this.cameraUrl(camera)}" alt="Mapa LiDAX">` : `<div class="empty">Mapová kamera zatím není dostupná.</div>`}
            <div class="subtitle">${camera || "N/A"}</div>
          </div>
          <div class="card span-4">
            <h2 class="section-title">Ovládání</h2>
            <div class="label">Aktivní mapa</div>
            <div class="value small">${this.state(select)}</div>
            <div class="subtitle">HA: ${this.state(activeMap)}</div>
            ${this.renderControls(select, mower)}
            ${this.renderButtonActions(buttons)}
          </div>

          <div class="card span-4">
            <h2 class="section-title">Aktuální sečení</h2>
            <div class="value">${this.state(progress)} %</div>
            <div class="bar"><div></div></div>
            <div class="subtitle">${this.state(mowedArea)} / ${this.state(targetArea)} m²</div>
          </div>
          <div class="card span-4">
            <h2 class="section-title">Runtime pozice</h2>
            ${this.renderRows(runtimeSensors)}
          </div>
          <div class="card span-4">
            <h2 class="section-title">Mapové entity</h2>
            ${this.renderRows(mapSensors)}
          </div>

          <div class="card span-5">
            <h2 class="section-title">Diagnostika</h2>
            ${this.renderRows(diagnosticSensors)}
          </div>
          <div class="card span-7">
            <h2 class="section-title">Kamery</h2>
            ${this.renderRows(cameras)}
          </div>

          <div class="card span-12">
            <h2 class="section-title">Plánování</h2>
            <div class="grid">
              <div class="span-4">${this.renderRows(scheduleSensors)}</div>
              <div class="span-4">${this.renderRows(scheduleTimes)}</div>
              <div class="span-4">${this.renderRows(scheduleSwitches)}</div>
            </div>
          </div>

          <div class="card span-12">
            <h2 class="section-title">Historie</h2>
            ${this.renderHistory(history)}
          </div>
        </div>
      </div>
    `;

    this.bindActions(select, mower);
  }
}

customElements.define("mova-lidax-panel", MovaLidaxPanel);
