import {get, put, BlobPreconditionFailedError} from '@vercel/blob';

export const ledgerKey = 'research-v1/admission.json';
export const runKey = id => 'research-v1/runs/' + id + '.json';
const options = {access: 'private', addRandomSuffix: false, contentType: 'application/json'};

export const storage = {
  async read(key) {
    const obj = await get(key, {access: 'private', useCache: false});
    if (!obj) return null;
    return {data: await new Response(obj.stream).json(), tag: obj.blob.etag};
  },
  async create(key, data) {
    await put(key, JSON.stringify(data), {...options, allowOverwrite: false});
  },
  async replace(key, tag, data) {
    if (typeof tag !== 'string' || !tag.trim()) throw Error('Private storage returned no ETag.');
    try {
      await put(key, JSON.stringify(data), {...options, allowOverwrite: true, ifMatch: tag});
      return true;
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) return false;
      throw e;
    }
  }
};
