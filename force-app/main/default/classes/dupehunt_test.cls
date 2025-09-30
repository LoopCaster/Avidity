@isTest public class dupehunt_test {
	@isTest static void count(){
		dupehunt.c('Account');
	}
	@isTest static void retrieve(){
		dupehunt.r('Account',new String[]{'Id'},0,1);
	}
	@isTest static void describe(){
		dupehunt.d();
	}
	@isTest static void fieldmap(){
		dupehunt.m('Account');
	}
}