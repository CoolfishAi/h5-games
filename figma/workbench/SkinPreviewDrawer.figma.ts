// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=201-106
// source=apps/h5-player/src/components/SkinPreviewDrawer.tsx
// component=SkinPreviewDrawer
import figma from 'figma'
const instance = figma.selectedInstance

const preset = instance.getEnum('Preset', {
  Light: 'light',
  Dark: 'dark',
})

const skinExpr =
  preset === 'dark'
    ? '{ themePrimary: "#7C3AED", accentColor: "#F472B6", cellBg: "#2E1065" }'
    : '{ themePrimary: "#DC2626", accentColor: "#FBBF24", cellBg: "#FFF7ED" }'

export default {
  example: figma.code`
    <SkinPreviewDrawer
      open={skinDrawerOpen}
      activityId={selectedActivityId}
      manifest={activeManifest}
      currentSkin={${skinExpr}}
      initialSkin={defaultSkinsByActivity[selectedActivityId]}
      onClose={() => setSkinDrawerOpen(false)}
    />
  `,
  imports: ['import { SkinPreviewDrawer } from "./components/SkinPreviewDrawer"'],
  id: 'cf-skin-preview-drawer',
  metadata: {
    nestable: false,
  },
}
