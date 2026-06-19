import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import OverlayPermissionBanner from './OverlayPermissionBanner'

describe('OverlayPermissionBanner', () => {
  it('웹(비네이티브)에선 아무것도 렌더하지 않는다', () => {
    const { container } = render(<OverlayPermissionBanner />)
    expect(container).toBeEmptyDOMElement()
  })
})
