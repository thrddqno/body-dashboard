import { Font } from '@react-pdf/renderer'
import type { GuideAssets } from './SessionGuide'

export function registerGuideFonts(assets: GuideAssets) {
  Font.register({
    family: 'Guide Sans',
    fonts: [
      { src: assets.regularFont, fontWeight: 400 },
      { src: assets.boldFont, fontWeight: 700 },
    ],
  })
  Font.registerHyphenationCallback((word) => [word])
}
