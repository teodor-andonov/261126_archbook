import { parentPath, joinPath } from '../project/files.js';

export async function compileModel(esbuild, files, entry) {
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'neutral',
    format: 'esm',
    plugins: [{
      name: 'archbook-project-files',
      setup(build) {
        build.onResolve({ filter: /.*/ }, ({ path, importer, kind }) => {
          if (kind === 'entry-point') return { path, namespace: 'archbook' };
          if (!path.startsWith('./') && !path.startsWith('../')) {
            return { errors: [{ text: 'Use a relative project import and access engine APIs through build({ cad }): ' + path }] };
          }
          const segments = joinPath(parentPath(importer), path).split('/');
          const resolved = [];
          for (const segment of segments) {
            if (segment === '..') {
              if (!resolved.length) return { errors: [{ text: 'Import leaves the model package: ' + path }] };
              resolved.pop();
            } else if (segment !== '.') resolved.push(segment);
          }
          if (!resolved.join('/').endsWith('.js')) {
            return { errors: [{ text: 'Model imports must specify their .js extension: ' + path }] };
          }
          return { path: resolved.join('/'), namespace: 'archbook' };
        });
        build.onLoad({ filter: /.*/, namespace: 'archbook' }, async ({ path }) => ({
          contents: await files.readText(path), loader: 'js',
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}
