import "server-only";

/**
 * Spark Verified remains unavailable until its production schema and private
 * evidence bucket have been installed and explicitly enabled.
 * Missing/invalid values are always treated as disabled.
 */
export function isSparkVerifiedEnabled(): boolean {
  return process.env.SPARK_VERIFIED_ENABLED === "true";
}
