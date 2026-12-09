import { describe, expect, test } from 'bun:test'
import { splitTitle, streamTitle } from './radio'

describe('streamTitle', () => {
  test('reads the title, keeping apostrophes inside it', () => {
    expect(streamTitle("StreamTitle='H1 - Nothing Changes';StreamUrl='&artist=H1&album=';")).toBe('H1 - Nothing Changes')
    expect(streamTitle("StreamTitle='El Train; Paal Singh - Sippin'';\0\0\0")).toBe("El Train; Paal Singh - Sippin'")
  })

  test('none when the block has no title', () => {
    expect(streamTitle("StreamTitle='';")).toBeNull()
    expect(streamTitle('')).toBeNull()
  })
})

describe('splitTitle', () => {
  test('artist before the first " - "', () => {
    expect(splitTitle('EL TRAIN & G MILLS - NEW DAE')).toEqual({ artist: 'EL TRAIN & G MILLS', title: 'NEW DAE' })
    expect(splitTitle('Kupla - Owls of the Night - Remix')).toEqual({ artist: 'Kupla', title: 'Owls of the Night - Remix' })
  })

  test('the whole string as the title when there is no artist', () => {
    expect(splitTitle('Station ID')).toEqual({ artist: null, title: 'Station ID' })
  })
})
