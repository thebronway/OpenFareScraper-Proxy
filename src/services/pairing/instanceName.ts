import { z } from 'zod';
import { MAX_INSTANCE_NAME_LENGTH } from './limits';

/** A paired instance's name, such as "OpenFareScraper Production". Letters, digits, spaces and . _ - ( ). */
export const instanceNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name for the instance.')
  .max(MAX_INSTANCE_NAME_LENGTH, `The name can be up to ${MAX_INSTANCE_NAME_LENGTH} characters.`)
  .regex(/^[\p{L}\p{N} ._()-]+$/u, 'The name can use letters, digits, spaces and . _ - ( ) only.')
  .transform((name) => name.replace(/\s+/g, ' '));
