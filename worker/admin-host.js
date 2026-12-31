// The editor's own address, admin.roanokebaptist.workers.dev. A workers.dev address is the Worker's
// name, so this Worker is called "admin" and hands every request to the website's Worker, which
// checks the sign-in and serves the editor. Cloudflare Access covers this whole address.
export default { fetch: (request, env) => env.SITE.fetch(request) };
