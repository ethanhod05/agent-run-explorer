import {get, put, BlobPreconditionFailedError} from '@vercel/blob';

export const ledgerKey = 'research-v1/admission.json';
export const runKey = id => 'research-v1/runs/' + id + '.json';
const options = {access: 'private', addRandomSuffix: false, contentType: 'application/json'};

export const storage = {
  async read(key) {
    // Compressed responses carry weak transport validators. Conditional writes
    // need the strong validator for the exact bytes returned by this read.
    const obj = await get(key, {access: 'private', useCache: false, headers: {'Accept-Encoding': 'identity'}});
    if (!obj) return null;
    return {data: await new Response(obj.stream).json(), tag: obj.blob.etag};
  },
  async create(key, data) {
    await put(key, JSON.stringify(data), {...options, allowOverwrite: false});
  },
  async replace(key, tag, data) {
    if (typeof tag !== 'string' || !/^"[^"]+"$/.test(tag)) throw Error('Private storage returned no strong ETag.');
    try {
      await put(key, JSON.stringify(data), {...options, allowOverwrite: true, ifMatch: tag});
      return true;
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) return false;
      throw e;
    }
  }
};
