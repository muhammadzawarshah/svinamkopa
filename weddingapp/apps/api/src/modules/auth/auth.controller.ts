import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginCodeDto } from './dto/login-code.dto';
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}
  @Post('code-login') login(@Body() dto: LoginCodeDto) { return this.authService.login(dto.code); }
}
