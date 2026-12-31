// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=32-195
// source=apps/h5-player/src/components/SiteChrome.tsx
// component=FloatingServiceBar
import figma from 'figma'
const instance = figma.selectedInstance

void instance

export default {
  example: figma.code`
    <FloatingServiceBar
      onOpenPricing={() => navigateTo("pricing")}
      onOpenVerify={() => navigateTo("verify")}
    />
  `,
  imports: ['import { FloatingServiceBar } from "./components/SiteChrome"'],
  id: 'cf-floating-service-bar',
  metadata: {
    nestable: true,
  },
}
