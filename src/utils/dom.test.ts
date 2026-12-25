import { replaceBody, replaceBodyOnIframeAdd, withMockProperties } from '../../tests/utils'

import { addStyleString, isAnyParentCrossOrigin, withIframe } from './dom'

describe('DOM utilities', () => {
  it('adds style string', () => {
    const element = document.createElement('div')
    addStyleString(element.style, '; width : 450px ; ; display: block  !important; text-align :center')
    expect((element.getAttribute('style') || '').split(/; */).sort()).toEqual([
      '',
      jasmine.stringMatching(/^display: block ! ?important$/),
      'text-align: center',
      'width: 450px',
    ])
  })

  it('checks for cross-origin iframe', () => {
    // Assuming the tests run only with Karma, which doesn't run tests inside an iframe
    expect(isAnyParentCrossOrigin()).toBeFalse()
  })

  describe('withIframe', () => {
    it("doesn't fail when document loading is delayed", async () => {
      try {
        let result: Promise<unknown> | null = null
        jasmine.clock().install()
        await withMockProperties(document, { body: { get: () => null } }, async () => {
          result = withIframe(() => ({}))
          // Ensure the promise remains pending while document.body is not available - for 500 ms
          jasmine.clock().tick(500)
          await expectAsync(result).toBePending()
        })
        // Advance (fake) time by 50ms to ensure that enough time is simulated for the withIframe function's default
        // polling interval to detect that document.body is available, allowing the promise in result to resolve.
        // This is necessary because withIframe performs repeated checks to ensure the DOM is ready before proceeding.
        jasmine.clock().tick(50)
        await expectAsync(result).toBeResolved()
      } finally {
        jasmine.clock().uninstall()
      }
    })

    describe('when the page replaces the body while the iframe loads', () => {
      // The srcdoc makes the iframe load asynchronously. `withIframe` adds the iframe before it returns a promise.
      const initialHtml = '<!doctype html><html><head></head><body></body></html>'
      let originalBody: HTMLElement

      beforeEach(() => {
        originalBody = document.body
      })

      afterEach(() => {
        replaceBody(originalBody)
      })

      it('retries in the new body', async () => {
        const action = jasmine.createSpy().and.returnValue('result')
        const result = withIframe(action, initialHtml)
        replaceBody(document.createElement('body'))
        await expectAsync(result).toBeResolvedTo('result')
        expect(action).toHaveBeenCalledTimes(1)
      })

      describe('on every attempt', () => {
        let stopReplacingBody: () => void

        beforeEach(() => {
          stopReplacingBody = replaceBodyOnIframeAdd()
        })

        afterEach(() => {
          stopReplacingBody()
        })

        it('rejects', async () => {
          const action = jasmine.createSpy()
          const result = withIframe(action, initialHtml)
          await expectAsync(result).toBeRejectedWithError('The iframe was detached from the document')
          expect(action).not.toHaveBeenCalled()
        })

        it('stops polling', async () => {
          jasmine.clock().install()
          try {
            let timerCalls = 0
            const mockSetTimeout = window.setTimeout
            const countingSetTimeout = (...args: Parameters<typeof window.setTimeout>) => {
              timerCalls++
              return mockSetTimeout(...args)
            }
            await withMockProperties(window, { setTimeout: { value: countingSetTimeout } }, async () => {
              const result = withIframe(() => 'unreachable', initialHtml)
              await tickAndFlush(1000)
              await expectAsync(result).toBeRejected()

              timerCalls = 0
              await tickAndFlush(1000)
              expect(timerCalls).toBe(0)
            })
          } finally {
            jasmine.clock().uninstall()
          }
        })
      })
    })
  })
})

/**
 * Advances the mock clock in 10 ms steps and lets promise callbacks run after each step.
 * A polling loop schedules its next timer after an `await`, so a single `tick` wouldn't reach it.
 */
async function tickAndFlush(durationMs: number) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += 10) {
    jasmine.clock().tick(10)
    for (let i = 0; i < 10; i++) {
      await Promise.resolve()
    }
  }
}
