import { getBrowserVersion, isAndroid, isGecko, isWebKit } from '../../tests/utils'

import getAudioBaseLatency, { SpecialFingerprint } from './audio_base_latency'

describe('Sources', () => {
  describe('audioBaseLatency', () => {
    it("doesn't fail", () => {
      const result = getAudioBaseLatency()
      const isAllowedPlatform = isAndroid() || isWebKit()
      if (!isAllowedPlatform) {
        expect(result).toBe(SpecialFingerprint.Disabled)
        return
      }

      if (!hasBaseLatencySupport()) {
        expect(result).toBe(SpecialFingerprint.NotSupported)
        return
      }

      if (isGecko()) {
        expect(result).toBe(0)
      } else {
        expect(result).toBeGreaterThan(0)
      }
    })

    it('returns a stable value', () => {
      const first = getAudioBaseLatency()
      const second = getAudioBaseLatency()
      expect(second).toBe(first)
    })

    it('handles Infinity case correctly', () => {
      const isAllowedPlatform = isAndroid() || isWebKit()
      if (!isAllowedPlatform || !hasBaseLatencySupport()) {
        return
      }

      const OriginalAudioContext = window.AudioContext

      class MockAudioContext {
        get baseLatency() {
          return Infinity
        }
      }

      window.AudioContext = MockAudioContext as typeof window.AudioContext

      try {
        const result = getAudioBaseLatency()
        expect(result).toBe(SpecialFingerprint.NotFinite)
      } finally {
        window.AudioContext = OriginalAudioContext
      }
    })
    it('closes the AudioContext after reading baseLatency', () => {
      const isAllowedPlatform = isAndroid() || isWebKit()
      if (!isAllowedPlatform || !hasBaseLatencySupport()) {
        return
      }

      const OriginalAudioContext = window.AudioContext
      const close = jasmine.createSpy('close').and.callFake(() => Promise.resolve())

      class MockAudioContext {
        get baseLatency() {
          // The value must be read while the context is still open
          expect(close).not.toHaveBeenCalled()
          return 0.01
        }
        close = close
      }

      window.AudioContext = MockAudioContext as unknown as typeof window.AudioContext

      try {
        const result = getAudioBaseLatency()
        expect(result).toBe(0.01)
        expect(close).toHaveBeenCalledTimes(1)
      } finally {
        window.AudioContext = OriginalAudioContext
      }
    })

    it('returns the value even if closing the AudioContext fails', () => {
      const isAllowedPlatform = isAndroid() || isWebKit()
      if (!isAllowedPlatform || !hasBaseLatencySupport()) {
        return
      }

      const OriginalAudioContext = window.AudioContext

      class MockAudioContext {
        get baseLatency() {
          return 0.01
        }
        close() {
          return Promise.reject(new Error('Artificial close error'))
        }
      }

      window.AudioContext = MockAudioContext as unknown as typeof window.AudioContext

      try {
        const result = getAudioBaseLatency()
        expect(result).toBe(0.01)
      } finally {
        window.AudioContext = OriginalAudioContext
      }
    })
  })
})

function hasBaseLatencySupport() {
  if (isWebKit()) {
    const { major, minor } = getBrowserVersion() || { major: 0, minor: 0 }
    if (major < 14) {
      return false
    } else if (major === 14) {
      return minor >= 1
    }
  }
  return true
}
