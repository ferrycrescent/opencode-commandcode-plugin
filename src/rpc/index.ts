import { Rpc } from "@opencode/plugin/rpc"

/**
 * The plugin's single RPC namespace. Methods and events are added as the
 * server features land; keeping the definition here lets the server, GUI, and
 * TUI share one typed contract.
 */
export const CommandCodeRpc = Rpc.define({
  id: "commandcode",
  methods: {},
  events: {},
})
