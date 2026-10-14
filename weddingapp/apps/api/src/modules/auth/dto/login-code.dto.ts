import { IsString, Length } from 'class-validator';
export class LoginCodeDto {
  @IsString()
  @Length(4, 4)
  code!: string;
}
