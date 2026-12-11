// Oriel camera wrapper (`oriel-camera-card`).
//
// HA's native picture cards render a camera either as a still image
// ('auto') or as a live stream. This wrapper shows the still by
// default and overlays a play/stop button so the user chooses when
// streaming starts; battery cameras stay cheap until asked.
// `live_default: true` opts into starting live (for cameras that
// have no snapshot at all).
//
// This is a plain HTMLElement, not a LitElement: it never re-renders
// on state changes. It only forwards `hass` to the contained native
// card and rebuilds its DOM when the config changes.
//
// Intentionally not listed in window.customCards — it only makes
// sense inside strategy-generated room views.

import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig } from '../types/lovelace';
import { localize } from '../utils/localize';

interface CameraCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string;
  /** Companion entities; their presence switches the inner card to picture-glance. */
  entities?: Array<{ entity: string }>;
  fit_mode?: 'cover' | 'contain' | 'fill';
  aspect_ratio?: string;
  /** Start streaming immediately instead of showing the still image. */
  live_default?: boolean;
}

// The slice of HA's native picture cards this wrapper drives.
type NativePictureCard = HTMLElement & {
  hass?: HomeAssistant;
  setConfig?: (config: LovelaceCardConfig) => void;
  getCardSize?: () => number;
};

interface CardHelpersWindow extends Window {
  loadCardHelpers?: () => Promise<{
    createCardElement(config: LovelaceCardConfig): NativePictureCard;
  }>;
}

class OrielCameraCard extends HTMLElement {
  private _hass?: HomeAssistant;
  private _config?: CameraCardConfig;
  private _innerCard?: NativePictureCard;
  private _toggleButton?: HTMLButtonElement;
  private _streaming = false;
  // Incremented on every (re)build request and on disconnect; an
  // async creation that finishes with a stale token is discarded.
  private _buildToken = 0;

  set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._innerCard) this._innerCard.hass = hass;
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  setConfig(config: CameraCardConfig): void {
    if (!config.entity) throw new Error('Camera entity must be specified');
    this._config = config;
    this._streaming = config.live_default === true;
    this._ensureInnerCard();
  }

  connectedCallback(): void {
    this.style.display = 'block';
    this.style.position = 'relative';
    this._ensureInnerCard();
  }

  disconnectedCallback(): void {
    this._buildToken++;
    this._innerCard = undefined;
    this._toggleButton = undefined;
  }

  getCardSize(): number {
    return this._innerCard?.getCardSize?.() ?? 3;
  }

  private _ensureInnerCard(): void {
    if (!this._config || !this.isConnected) return;

    if (this._innerCard) {
      this._refreshInnerCard();
      this._renderContents();
      return;
    }

    const token = ++this._buildToken;
    void this._createInnerCard(this._innerConfig())
      .then((card) => {
        if (this._buildToken > token) return;
        this._innerCard = card;
        this._refreshInnerCard();
        this._renderContents();
      })
      .catch(() => {
        if (this._buildToken <= token) this._innerCard = undefined;
      });
  }

  private async _createInnerCard(config: LovelaceCardConfig): Promise<NativePictureCard> {
    const helpersWindow = window as CardHelpersWindow;
    if (helpersWindow.loadCardHelpers) {
      const helpers = await helpersWindow.loadCardHelpers();
      return helpers.createCardElement(config);
    }
    return config.type === 'picture-glance'
      ? this._instantiateNative('hui-picture-glance-card', config)
      : this._instantiateNative('hui-picture-entity-card', config);
  }

  private async _instantiateNative(
    tagName: 'hui-picture-glance-card' | 'hui-picture-entity-card',
    config: LovelaceCardConfig
  ): Promise<NativePictureCard> {
    await customElements.whenDefined(tagName);
    const card = document.createElement(tagName) as NativePictureCard;
    card.setConfig?.(config);
    return card;
  }

  private _innerConfig(): LovelaceCardConfig {
    const config = this._config;
    if (!config) throw new Error('Camera card config is missing');
    const shared = {
      camera_image: config.entity,
      camera_view: this._streaming ? 'live' : 'auto',
      fit_mode: config.fit_mode ?? 'cover',
      ...(config.aspect_ratio ? { aspect_ratio: config.aspect_ratio } : {}),
    };

    if (config.entities?.length) {
      return {
        type: 'picture-glance',
        title: config.name,
        entities: config.entities,
        tap_action: { action: 'more-info' },
        ...shared,
      };
    }

    return {
      type: 'picture-entity',
      entity: config.entity,
      name: config.name,
      show_name: true,
      show_state: false,
      tap_action: { action: 'more-info' },
      ...shared,
    };
  }

  private _refreshInnerCard(): void {
    if (!this._innerCard || !this._config) return;
    this._innerCard.setConfig?.(this._innerConfig());
    if (this._hass) this._innerCard.hass = this._hass;
    this._syncToggleButton();
  }

  private _renderContents(): void {
    if (!this._innerCard) return;
    this._toggleButton = undefined;
    this.replaceChildren(this._innerCard);

    const button = document.createElement('button');
    button.type = 'button';
    button.style.position = 'absolute';
    button.style.top = '8px';
    button.style.right = '8px';
    button.style.zIndex = '2';
    button.style.width = '40px';
    button.style.height = '40px';
    button.style.border = '0';
    button.style.borderRadius = '50%';
    button.style.display = 'flex';
    button.style.alignItems = 'center';
    button.style.justifyContent = 'center';
    button.style.cursor = 'pointer';
    button.style.color = 'white';
    button.style.background = 'rgba(0,0,0,.55)';
    button.style.backdropFilter = 'blur(4px)';
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this._streaming = !this._streaming;
      this._refreshInnerCard();
    });
    this._toggleButton = button;
    this.appendChild(button);
    this._syncToggleButton();
  }

  private _syncToggleButton(): void {
    if (!this._toggleButton) return;
    const icon = document.createElement('ha-icon');
    icon.setAttribute('icon', this._streaming ? 'mdi:stop' : 'mdi:play');
    this._toggleButton.replaceChildren(icon);
    this._toggleButton.title = localize(this._streaming ? 'room.stop_camera_stream' : 'room.start_camera_stream');
    this._toggleButton.setAttribute('aria-label', this._toggleButton.title);
  }
}

customElements.define('oriel-camera-card', OrielCameraCard);
