import './shared/messages'
import './shared/schemas'
import { isServer } from '@dcl/sdk/network'

export function main() {
  if (isServer()) {
    return import('./server/setup').then(({ setupServer }) => setupServer())
  } else {
    return import('./client/setup').then(({ setupClient }) => setupClient())
  }
}
