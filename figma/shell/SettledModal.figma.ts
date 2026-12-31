// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=134-221
// source=packages/shell/src/components/SettledModal.tsx
// component=SettledModal
import figma from 'figma'
const instance = figma.selectedInstance

const eligible = instance.getEnum('Eligible', {
  True: true,
  False: false,
})

const resultExpr = eligible ? 'eligibleSettledResult' : 'ineligibleSettledResult'

export default {
  example: figma.code`
    <SettledModal
      result={${resultExpr}}
      minScoreToDraw={60}
      remainingPlaysToday={4}
      drawing={false}
      onDraw={() => void postGameDraw()}
      onReplay={() => void startScoreGame()}
      onClose={resetToReady}
    />
  `,
  imports: ['import { SettledModal } from "@h5-games/shell"'],
  id: 'h5-settled-modal',
  metadata: {
    nestable: false,
  },
}
