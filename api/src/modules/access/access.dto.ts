import { IsString, Length } from 'class-validator';

/** Name a visitor gives at the access gate, stored against their IP. */
export class RegisterVisitorDto {
  @IsString() @Length(1, 80) name!: string;
}
