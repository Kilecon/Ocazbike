import { prepareDatabase } from "./prepareDatabase";
import { loadRuntimeEnvironment } from "./shared/config/secrets";
import { configureLogger } from "./shared/observability/logger";

const env = loadRuntimeEnvironment(process.env);
configureLogger(env);
const { sqlite } = await prepareDatabase(env);
sqlite.close();
