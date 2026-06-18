"""Button entities for MOVA LiDAX actions."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from homeassistant.components.button import ButtonEntity, ButtonEntityDescription
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import EntityCategory
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .coordinator import MovaLidaxCoordinator
from .entity import MovaLidaxEntity


@dataclass(frozen=True, kw_only=True)
class MovaLidaxButtonDescription(ButtonEntityDescription):
    """Description for a MOVA LiDAX button."""

    action: str
    available_fn: Callable[[Any], bool] | None = None


BUTTONS: tuple[MovaLidaxButtonDescription, ...] = (
    MovaLidaxButtonDescription(
        key="locate",
        name="Locate",
        icon="mdi:map-marker-radius",
        action="locate",
    ),
    MovaLidaxButtonDescription(
        key="clear_warning",
        name="Clear Warning",
        icon="mdi:alert-remove-outline",
        action="clear_warning",
        available_fn=lambda device: bool(device.status.has_warning),
    ),
    MovaLidaxButtonDescription(
        key="start_fast_mapping",
        name="Start Fast Mapping",
        icon="mdi:map-plus",
        action="start_fast_mapping",
        entity_category=EntityCategory.CONFIG,
        available_fn=lambda device: bool(device.status.mapping_available),
    ),
    MovaLidaxButtonDescription(
        key="start_mapping",
        name="Start Mapping",
        icon="mdi:map-marker-path",
        action="start_mapping",
        entity_category=EntityCategory.CONFIG,
        available_fn=lambda device: bool(device.status.mapping_available),
    ),
)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    """Set up MOVA LiDAX button entities."""
    coordinator: MovaLidaxCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(MovaLidaxActionButton(coordinator, description) for description in BUTTONS)


class MovaLidaxActionButton(MovaLidaxEntity, ButtonEntity):
    """Button that calls a supported device action."""

    entity_description: MovaLidaxButtonDescription

    def __init__(self, coordinator: MovaLidaxCoordinator, description: MovaLidaxButtonDescription) -> None:
        super().__init__(coordinator)
        self.entity_description = description
        self._attr_name = description.name
        self._attr_icon = description.icon
        self._attr_entity_category = description.entity_category

    @property
    def unique_id(self) -> str:
        return f"{self.device.mac}_{self.entity_description.key}"

    @property
    def available(self) -> bool:
        if not super().available:
            return False
        if self.entity_description.available_fn is None:
            return True
        return self.entity_description.available_fn(self.device)

    async def async_press(self) -> None:
        """Press the button."""
        action = getattr(self.device, self.entity_description.action)
        await self._exec(action)
