// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=32-194
// source=apps/h5-player/src/components/PricingPage.tsx
// component=PricingPage
import figma from 'figma'
const instance = figma.selectedInstance

const tier = instance.getEnum('Tier', {
  Standard: 'standard',
  Featured: 'featured',
})

const tierNote =
  tier === 'featured'
    ? 'Featured pricing tier with highlighted badge and primary CTA'
    : 'Standard pricing tier card'

export default {
  example: figma.code`
    {/* ${tierNote} */}
    <PricingPage onNavigate={navigateTo} />
  `,
  imports: ['import { PricingPage } from "./components/PricingPage"'],
  id: 'cf-pricing-card',
  metadata: {
    nestable: false,
  },
}
