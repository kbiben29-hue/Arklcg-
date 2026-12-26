import assert from 'node:assert/strict'
import { test } from 'node:test'
import { swipeAxis, swipeCloses } from './swipe'

test('only a clear swipe to the right counts; scrolling and taps do not', () => {
	assert.equal(swipeAxis(5, 5), 'wait')
	assert.equal(swipeAxis(20, 4), 'swipe')
	assert.equal(swipeAxis(20, 18), 'other')
	assert.equal(swipeAxis(2, 30), 'other')
	assert.equal(swipeAxis(-30, 0), 'other')
})

test('a long swipe or a quick flick closes; a short slow one springs back', () => {
	assert.equal(swipeCloses(120, 0), true)
	assert.equal(swipeCloses(50, 0.8), true)
	assert.equal(swipeCloses(50, 0.1), false)
	assert.equal(swipeCloses(20, 2), false)
})
