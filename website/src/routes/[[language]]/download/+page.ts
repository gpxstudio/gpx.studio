export async function load({ params }) {
    const language = params.language ?? 'en';

    return {
        downloadModule: await import(`./../../../lib/docs/${language}/download.mdx`),
    };
}
