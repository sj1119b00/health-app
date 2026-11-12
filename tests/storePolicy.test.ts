// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'

const policy = readFileSync(new URL('../public/privacy-ios.html', import.meta.url), 'utf8')
describe('published iPhone privacy disclosures', () => {
  it('discloses optional OpenAI transfer and body/fitness scope in both languages', () => {
    expect(policy).toContain('OpenAI')
    expect(policy).toContain('체지방률')
    expect(policy).toContain('body fat')
    expect(policy).toContain('명시적으로 동의')
    expect(policy).toContain('explicit consent')
    expect(policy).not.toContain('이 데이터는 운영자의 서버나 제3자에게 전송되지 않으며')
    expect(policy).not.toContain('No data is shared with any third party.')
  })
  it('distinguishes local deletion and provider retention without promising zero storage', () => {
    expect(policy).toContain('https://openai.com/policies/privacy-policy/')
    expect(policy).toContain('이미 전송된')
    expect(policy).toContain('already sent')
    expect(policy).toContain('mailto:sj1119b00@gmail.com')
  })
  it('ships a public support page without advertising unsupported iOS services', () => {
    const url = new URL('../public/support.html', import.meta.url)
    expect(existsSync(url)).toBe(true)
    if (!existsSync(url)) return
    const support = readFileSync(url, 'utf8')
    expect(support).toContain('mailto:sj1119b00@gmail.com')
    expect(support).toContain('privacy.html')
    expect(support).toContain('ChatGPT')
  })
})
