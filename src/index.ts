import './shared/messages'
import './shared/schemas'
import { isServer } from '~system/EngineApi'

export async function main() {
  if ((await isServer({})).isServer) {
    return import('./server/setup').then(({ setupServer }) => setupServer())
  } else {
    return import('./client/setup').then(({ setupClient }) => setupClient())
  }
}
