import { isPromise, suppressUnhandledRejectionWarning } from '../utils/async'
import { isAndroid, isWebKit } from '../utils/browser'

export const enum SpecialFingerprint {
  /** The browser doesn't support AudioContext or baseLatency */
  NotSupported = -1,
  /** Entropy source is disabled because of console warnings */
  Disabled = -2,
  /** Weird case where `baseLatency` is not a float number but `Infinity` instead */
  NotFinite = -3,
}

export default function getAudioContextBaseLatency(): number {
  // The signal emits warning in Chrome and Firefox, therefore it is enabled on Safari where it doesn't produce warning
  // and on Android where it's less visible
  const isAllowedPlatform = isAndroid() || isWebKit()
  if (!isAllowedPlatform) {
    return SpecialFingerprint.Disabled
  }

  if (!window.AudioContext) {
    return SpecialFingerprint.NotSupported
  }

  const context = new AudioContext()
  const latency = context.baseLatency
  closeAudioContext(context)

  if (latency === null || latency === undefined) {
    return SpecialFingerprint.NotSupported
  }

  if (!isFinite(latency)) {
    return SpecialFingerprint.NotFinite
  }

  return latency
}

/**
 * The context is needed only to read `baseLatency`. Left open, it joins the OS audio session: on iOS with CarPlay
 * connected, this pauses the vehicle's own audio sources (e.g. FM radio) while the page is open.
 * See https://github.com/fingerprintjs/fingerprintjs/issues/1234
 */
function closeAudioContext(context: AudioContext) {
  // `close` is missing in some old WebKit versions
  if (typeof context.close !== 'function') {
    return
  }

  // Closing is only a cleanup, so a failure to close must not affect the entropy component
  const result = context.close()
  if (isPromise(result)) {
    suppressUnhandledRejectionWarning(result)
  }
}
