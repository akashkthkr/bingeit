// Where the screens read images from (InitMessage.imagesThroughEngine).
import { ENGINE } from '../../ui/service-client';

export function imageSource(throughEngine: boolean): (url: string) => string {
  return throughEngine ? (url) => `${ENGINE}/img?u=${encodeURIComponent(url)}` : (url) => url;
}
