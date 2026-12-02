// @ts-ignore - generated during build (esbuild server.ts -> api/_server.cjs)
import serverAppModule from "./_server.cjs";

const app: any = (serverAppModule as any)?.default || serverAppModule;

export default function handler(req: any, res: any) {
  if (req.body !== undefined && req._body === undefined) {
    req._body = true;
  }
  return app(req, res);
}
