import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { AddWeddingPaymentDto, SaveBudgetDto } from './budgets.dto';
import { BudgetsService } from './budgets.service';
@Controller('platform/organizer-budgets')
@UseGuards(PlatformAuthGuard)
export class BudgetsController {
 constructor(private readonly budgets:BudgetsService){}
 @Get() list(@CurrentUser() user:PlatformPrincipal){return this.budgets.list(user);}
 @Put(':id') save(@CurrentUser() user:PlatformPrincipal,@Param('id',ParseUUIDPipe) id:string,@Body() input:SaveBudgetDto){return this.budgets.save(user,id,input);}
 @Get(':id/payments') payments(@CurrentUser() user:PlatformPrincipal,@Param('id',ParseUUIDPipe) id:string){return this.budgets.payments(user,id);}
 @Post(':id/payments') add(@CurrentUser() user:PlatformPrincipal,@Param('id',ParseUUIDPipe) id:string,@Body() input:AddWeddingPaymentDto){return this.budgets.add(user,id,input);}
 @Post(':id/payments/:paymentId/void') voidPayment(@CurrentUser() user:PlatformPrincipal,@Param('id',ParseUUIDPipe) id:string,@Param('paymentId',ParseUUIDPipe) paymentId:string){return this.budgets.voidPayment(user,id,paymentId);}
}
