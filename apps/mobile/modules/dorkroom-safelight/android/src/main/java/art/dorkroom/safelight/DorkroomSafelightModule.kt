package art.dorkroom.safelight

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DorkroomSafelightModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DorkroomSafelight")

    View(MultiplyView::class) {}
  }
}
