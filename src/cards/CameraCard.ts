// Camera tile with an opt-in live view (`oriel-camera-card`).
//
// A camera tile normally presents either a still frame or a rolling
// stream. For battery-backed cameras the rolling stream is the
// expensive option, so this element starts from the still frame and
// leaves the choice to the viewer: a round button in the corner
// flips between the still and the live stream. Setting
// `live_default: true` skips the still frame entirely, for cameras
// that never produce a usable snapshot.
//
// The element is a plain HTMLElement rather than a LitElement on
// purpose. Its content does not depend on entity state changes — HA
// pushes a fresh `hass` object many times a minute, and all this
// element needs to do with each one is hand it through to the native
// picture card inside. Rebuilding the subtree on every push would
// restart streams for no benefit.
//
// Strategy-generated room views are the only intended home for this
// element, so it is deliberately absent from `window.customCards`
// (the card picker registry): users meet it as part of a generated
// room view, not as a card they place by hand.

import type { HomeAssistant } from '../types/homeassistant';
import type { LovelaceCardConfig } from '../types/lovelace';
import { localize } from '../utils/localize';

/** How the inner picture card crops the camera frame. */
type PictureFitMode = 'cover' | 'contain' | 'fill';

/** Config accepted by `setConfig` — the shape room views emit. */
interface CameraCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string;
  /**
   * Companion entities (motion sensor, light, …). Their presence
   * switches the inner card to a picture-glance card that can show
   * the companions underneath the camera image.
   */
  entities?: { entity: string }[];
  fit_mode?: PictureFitMode;
  aspect_ratio?: string;
  /** Begin in the live stream instead of showing the still frame. */
  live_default?: boolean;
}

/** The parts of HA's native picture cards this element drives. */
type NativePictureElement = HTMLElement & {
  hass?: HomeAssistant;
  setConfig?: (config: LovelaceCardConfig) => void;
  getCardSize?: () => number;
};

interface CardHelperHost extends Window {
  loadCardHelpers?: () => Promise<{
    createCardElement(config: LovelaceCardConfig): NativePictureElement;
  }>;
}

/** Appearance of the round play/stop button overlaid on the picture. */
const TOGGLE_BUTTON_STYLE: Partial<CSSStyleDeclaration> = {
  position: 'absolute',
  top: '8px',
  right: '8px',
  zIndex: '2',
  width: '40px',
  height: '40px',
  border: '0',
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  color: 'white',
  background: 'rgba(0,0,0,.55)',
  backdropFilter: 'blur(4px)',
};

/** A tap that asks HA to open the entity's more-info dialog. */
function moreInfoTapAction(): { action: string } {
  return { action: 'more-info' };
}

/** True when the config carries companion entities for a glance card. */
function hasCompanionEntities(config: CameraCardConfig): boolean {
  return (config.entities?.length ?? 0) > 0;
}

/** Fields shared by both inner picture cards, from wrapper config + stream state. */
function sharedPictureFields(config: CameraCardConfig, streamingLive: boolean): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    camera_image: config.entity,
    camera_view: streamingLive ? 'live' : 'auto',
    fit_mode: config.fit_mode ?? 'cover',
  };
  if (config.aspect_ratio) fields.aspect_ratio = config.aspect_ratio;
  return fields;
}

/** The native picture-card config for a wrapper config in a given stream state. */
function innerConfigFor(config: CameraCardConfig, streamingLive: boolean): LovelaceCardConfig {
  const shared = sharedPictureFields(config, streamingLive);
  if (hasCompanionEntities(config)) {
    return {
      type: 'picture-glance',
      title: config.name,
      entities: config.entities,
      tap_action: moreInfoTapAction(),
      ...shared,
    };
  }
  return {
    type: 'picture-entity',
    entity: config.entity,
    name: config.name,
    show_name: true,
    show_state: false,
    tap_action: moreInfoTapAction(),
    ...shared,
  };
}

/** Create a native picture element directly, waiting for its registration first. */
async function instantiateDirectly(
  tagName: 'hui-picture-glance-card' | 'hui-picture-entity-card',
  config: LovelaceCardConfig
): Promise<NativePictureElement> {
  await customElements.whenDefined(tagName);
  const element = document.createElement(tagName) as NativePictureElement;
  element.setConfig?.(config);
  return element;
}

/**
 * Create the inner native card for `config`, using HA's card-helper
 * loader when the host provides one and direct element creation
 * as the fallback.
 */
function createInnerPicture(config: LovelaceCardConfig): Promise<NativePictureElement> {
  const host = window as CardHelperHost;
  if (host.loadCardHelpers) {
    return host.loadCardHelpers().then((helpers) => helpers.createCardElement(config));
  }
  const tagName = config.type === 'picture-glance' ? 'hui-picture-glance-card' : 'hui-picture-entity-card';
  return instantiateDirectly(tagName, config);
}

/** Round corner button that toggles the stream; `onPressed` runs on each click. */
function buildToggleButton(onPressed: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  Object.assign(button.style, TOGGLE_BUTTON_STYLE);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onPressed();
  });
  return button;
}

/** Point a toggle button at the correct icon and tooltip for the stream state. */
function paintToggleButton(button: HTMLButtonElement, streamingLive: boolean): void {
  const icon = document.createElement('ha-icon');
  icon.setAttribute('icon', streamingLive ? 'mdi:stop' : 'mdi:play');
  button.replaceChildren(icon);
  const label = localize(streamingLive ? 'room.stop_camera_stream' : 'room.start_camera_stream');
  button.title = label;
  button.setAttribute('aria-label', label);
}

class OrielCameraCardElement extends HTMLElement {
  private currentHass?: HomeAssistant;
  private currentConfig?: CameraCardConfig;
  private innerCard?: NativePictureElement;
  private toggleButton?: HTMLButtonElement;
  private streamingLive = false;
  // Bumped whenever a build starts or the element disconnects; an
  // async creation that settles with an outdated generation number
  // is dropped instead of being mounted.
  private buildGeneration = 0;

  set hass(incoming: HomeAssistant | undefined) {
    this.currentHass = incoming;
    if (this.innerCard) this.innerCard.hass = incoming;
  }

  get hass(): HomeAssistant | undefined {
    return this.currentHass;
  }

  setConfig(config: CameraCardConfig): void {
    if (!config.entity) {
      throw new Error('Camera entity must be specified');
    }
    this.currentConfig = config;
    this.streamingLive = config.live_default === true;
    this.refreshOrCreate();
  }

  connectedCallback(): void {
    Object.assign(this.style, { display: 'block', position: 'relative' });
    this.refreshOrCreate();
  }

  disconnectedCallback(): void {
    this.buildGeneration++;
    this.innerCard = undefined;
    this.toggleButton = undefined;
  }

  getCardSize(): number {
    return this.innerCard?.getCardSize?.() ?? 3;
  }

  /** Reconfigure the mounted inner card, or start creating one if needed. */
  private refreshOrCreate(): void {
    if (!this.currentConfig || !this.isConnected) return;
    if (this.innerCard) {
      this.syncInnerCard();
      this.mountInner();
      return;
    }
    this.beginCreation();
  }

  /** Asynchronously create the inner card and mount it, unless superseded. */
  private beginCreation(): void {
    const config = this.currentConfig;
    if (!config) return;
    const generation = ++this.buildGeneration;
    void createInnerPicture(innerConfigFor(config, this.streamingLive))
      .then((card) => {
        if (this.buildGeneration !== generation) return;
        this.innerCard = card;
        this.syncInnerCard();
        this.mountInner();
      })
      .catch(() => {
        if (this.buildGeneration === generation) this.innerCard = undefined;
      });
  }

  /** Push the current config (and latest hass, if any) into the inner card. */
  private syncInnerCard(): void {
    if (!this.innerCard || !this.currentConfig) return;
    this.innerCard.setConfig?.(innerConfigFor(this.currentConfig, this.streamingLive));
    if (this.currentHass) this.innerCard.hass = this.currentHass;
    this.paintToggle();
  }

  /** Put the inner card and its toggle button into the host element. */
  private mountInner(): void {
    if (!this.innerCard) return;
    if (!this.toggleButton) {
      this.toggleButton = buildToggleButton(() => this.flipStream());
    }
    this.replaceChildren(this.innerCard, this.toggleButton);
    this.paintToggle();
  }

  /** Flip between still frame and live stream, then reconfigure the inner card. */
  private flipStream(): void {
    this.streamingLive = !this.streamingLive;
    this.syncInnerCard();
  }

  /** Refresh the toggle button's icon and labels for the current stream state. */
  private paintToggle(): void {
    if (this.toggleButton) {
      paintToggleButton(this.toggleButton, this.streamingLive);
    }
  }
}

customElements.define('oriel-camera-card', OrielCameraCardElement);
