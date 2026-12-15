import { Module, type DynamicModule } from '@nestjs/common';

/** Deliberately inert opt-in boundary. No providers/hooks/default imports.
 * Future activation must follow CLI-generated migration review/application,
 * schema/DB tests, physical admission qualification and runtime composition.
 * A boolean/environment flag is NOT sufficient evidence to bypass this gate. */
@Module({})
export class ProcessingWriterRegistryModule {
  static register(): DynamicModule {
    throw new Error(
      'CLI-generated processing binding migration is not qualified',
    );
  }
}
