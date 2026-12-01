import { Plugin } from "@opencode/plugin"

import { PLUGIN_ID } from "../shared/constants"

/**
 * Server entry point.
 *
 * Milestone 1 only establishes the loadable plugin. Integration registration,
 * credential handling, the HTTP client, provider transform, storage, and RPC
 * handlers arrive in later milestones.
 */
export default Plugin.define({
  id: PLUGIN_ID,
  async setup() {
    // Wired up in milestone 4.
  },
})
