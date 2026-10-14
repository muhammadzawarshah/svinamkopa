import { IsString, MinLength } from 'class-validator';
export class AskQuestionDto { @IsString() @MinLength(2) question!: string; @IsString() askedBy = 'Guest'; }
export class AnswerQuestionDto { @IsString() @MinLength(1) answer!: string; @IsString() answeredBy!: string; }
