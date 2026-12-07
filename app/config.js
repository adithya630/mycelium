// Mycelium — connection settings for Spore Manpower's database.
// The publishable key is safe here: it only works together with a signed-in,
// approved account (and, for the registration page, can only add a registration).
window.MYCELIUM_CONFIG = {
  supabaseUrl: "https://fkcvjwmpkotoxhhmxyjh.supabase.co",
  supabaseKey: "sb_publishable_ICoRmYLwYP6R0tzpJTvFfA_X_Qm-6pU",
  // Spore line (calls inside Mycelium). Remove this line to switch the dialer off.
  lineUrl: "https://spore-cloud-line.adithya-42a.workers.dev"
};
