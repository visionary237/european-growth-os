/* Public entry point of the Growth OS engine (pure; bundled for n8n and the browser). */
'use strict';
module.exports = {
  util: require('./util.cjs'),
  stats: require('./stats.cjs'),
  schema: require('./schema.cjs'),
  curves: require('./curves.cjs'),
  kpi: require('./kpi.cjs'),
  scale: require('./scale.cjs'),
  handover: require('./handover.cjs'),
  experiments: require('./experiments.cjs'),
  modules: require('./modules.cjs'),
  agents: require('./agents.cjs'),
  rubicon: require('./rubicon-bridge.cjs'),
  // V2 extensions
  finops: require('./finops.cjs'),
  outbound: require('./outbound.cjs'),
  channels: require('./channels.cjs'),
  playbooks: require('./playbooks.cjs'),
  workforce: require('./workforce.cjs'),
  executive: require('./executive.cjs'),
  v2: require('./v2.cjs'),
};
