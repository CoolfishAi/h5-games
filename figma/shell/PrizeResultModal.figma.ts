// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=134-188
// source=packages/shell/src/components/PrizeResultModal.tsx
// component=PrizeResultModal
import figma from 'figma'
const instance = figma.selectedInstance

const kind = instance.getEnum('Kind', {
  RedeemCode: 'issued',
  LeadCapture: 'pending_lead',
  LeadSubmitted: 'lead_submitted',
  Miss: 'miss',
})

let drawExpr: string
if (kind === 'issued') {
  drawExpr = 'issuedDrawResponse'
} else if (kind === 'pending_lead') {
  drawExpr = 'pendingLeadDrawResponse'
} else if (kind === 'lead_submitted') {
  drawExpr = 'leadSubmittedDrawResponse'
} else {
  drawExpr = 'missDrawResponse'
}

export default {
  example: figma.code`
    <PrizeResultModal
      draw={${drawExpr}}
      remainingPlaysToday={4}
      onSubmitLead={submitLead}
      onLeadSubmitted={onLeadSubmitted}
      onOpenMyPrizes={closeResultAndOpenPrizes}
      onClose={resetToReady}
    />
  `,
  imports: ['import { PrizeResultModal } from "@h5-games/shell"'],
  id: 'h5-prize-result-modal',
  metadata: {
    nestable: false,
  },
}
