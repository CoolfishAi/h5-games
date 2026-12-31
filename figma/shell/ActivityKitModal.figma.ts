// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=134-297
// source=packages/shell/src/components/ActivityKitModal.tsx
// component=ActivityKitModal
import figma from 'figma'
const instance = figma.selectedInstance

const initialTab = instance.getEnum('Tab', {
  Info: 'info',
  Leaderboard: 'leaderboard',
  Prizes: 'prizes',
})

export default {
  example: figma.code`
    <ActivityKitModal
      initialTab="${initialTab}"
      activity={activeActivity}
      prizeInventory={shellData.prizeInventory}
      api={api}
      onSubmitLead={submitLead}
      onClose={() => setKitTab(null)}
    />
  `,
  imports: ['import { ActivityKitModal } from "@h5-games/shell"'],
  id: 'h5-activity-kit-modal',
  metadata: {
    nestable: false,
  },
}
