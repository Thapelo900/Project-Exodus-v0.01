import { engine } from '@dcl/sdk/ecs'
import { Deployment } from './schemas'

// One Explorer scene can contain several deployments. A scoped query must
// exclude other missions before choosing a target, pickup, or match clock.
export function deploymentQuery(current:()=>string):typeof engine.getEntitiesWith {
  return (function* (...components:any[]) {
    const id=current()
    for (const row of (engine.getEntitiesWith as any)(...components)) {
      const tag=Deployment.getOrNull(row[0])
      if (!tag || tag.id===id) yield row
    }
  }) as typeof engine.getEntitiesWith
}
