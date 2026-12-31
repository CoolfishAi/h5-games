// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=201-195
// source=apps/h5-player/src/components/RedeemVerifyDesk.tsx
// component=RedeemVerifyDesk
import figma from 'figma'
const instance = figma.selectedInstance

const status = instance.getEnum('Status', {
  Idle: 'idle',
  Success: 'success',
  Error: 'error',
})

const statusNote =
  status === 'success'
    ? 'Verification succeeded: displays redeemed prize summary'
    : status === 'error'
      ? 'Verification failed: displays invalid/already-redeemed error alert'
      : 'Idle verification form awaiting redeem code and admin key'

export default {
  example: figma.code`
    {/* ${statusNote} */}
    <RedeemVerifyDesk api={api} />
  `,
  imports: ['import { RedeemVerifyDesk } from "./components/RedeemVerifyDesk"'],
  id: 'cf-redeem-verify-panel',
  metadata: {
    nestable: false,
  },
}
