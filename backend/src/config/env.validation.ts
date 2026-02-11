import { plainToInstance } from 'class-transformer';
import {
    IsEnum,
    IsNumber,
    IsOptional,
    IsString,
    Max,
    Min,
    validateSync,
} from 'class-validator';

enum Environment {
    Development = 'development',
    Production = 'production',
    Test = 'test',
}

class EnvironmentVariables {
    @IsEnum(Environment)
    @IsOptional()
    NODE_ENV: Environment = Environment.Development;

    @IsNumber()
    @IsOptional()
    PORT: number = 4000;

    @IsString()
    @IsOptional()
    DB_HOST: string = 'localhost';

    @IsNumber()
    @IsOptional()
    DB_PORT: number = 3306;

    @IsString()
    @IsOptional()
    DB_USERNAME: string;

    @IsString()
    @IsOptional()
    DB_PASSWORD: string;

    @IsString()
    @IsOptional()
    DB_DATABASE: string;

    @IsNumber()
    @Min(0)
    @Max(5000)
    @IsOptional()
    API_DELAY: number = 0;

    @IsNumber()
    @Min(1)
    @IsOptional()
    MAX_KEYWORDS_COUNT: number = 7;
}

export function validate(config: Record<string, unknown>) {
    const validatedConfig = plainToInstance(
        EnvironmentVariables,
        config,
        { enableImplicitConversion: true },
    );
    const errors = validateSync(validatedConfig, { skipMissingProperties: false });

    if (errors.length > 0) {
        throw new Error(errors.toString());
    }
    return validatedConfig;
}