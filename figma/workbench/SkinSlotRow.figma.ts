// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=32-82
// source=apps/h5-player/src/components/SkinPreviewDrawer.tsx
// component=SkinPreviewDrawer
import figma from 'figma'
const instance = figma.selectedInstance

const slotKeyNode = instance.findText('SlotKey')
const hexValueNode = instance.findText('HexValue')
const slotKey =
  slotKeyNode && slotKeyNode.type === 'TEXT' ? slotKeyNode.textContent : 'themePrimary'
const hexValue =
  hexValueNode && hexValueNode.type === 'TEXT' ? hexValueNode.textContent : '#E11D48'
const safeSlotKey = JSON.stringify(slotKey)
const safeHexValue = JSON.stringify(hexValue)

export default {
  example: figma.code`
    <SkinPreviewDrawer
      open={skinDrawerOpen}
      activityId={selectedActivityId}
      manifest={activeManifest}
      currentSkin={{ ${safeSlotKey}: ${safeHexValue} }}
      initialSkin={defaultSkinsByActivity[selectedActivityId]}
      onClose={() => setSkinDrawerOpen(false)}
    />
  `,
  imports: ['import { SkinPreviewDrawer } from "./components/SkinPreviewDrawer"'],
  id: 'cf-skin-slot-row',
  metadata: {
    nestable: false,
  },
}
